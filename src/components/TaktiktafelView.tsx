import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Player,
  TeamEvent,
  TaktikBoardConfig,
  TaktikPositionSlot,
  UserRole,
} from '../types/football';
import {
  computePlayerCombinedPerformanceRating,
  formatStarRatingValue,
} from '../utils/playerStats';
import {
  Award,
  RotateCcw,
  Move,
  Save,
  Check,
  Lock,
  Star,
  Eraser,
  X,
  Edit2,
  UserPlus,
} from 'lucide-react';
import { SectionBannerContainer, SectionBannerEditButton } from './SectionBannerCustomizer';

interface TaktiktafelViewProps {
  players: Player[];
  events?: TeamEvent[];
  userRole?: UserRole;
  savedTaktik?: TaktikBoardConfig;
  onUpdateTaktik?: (config: TaktikBoardConfig) => void;
  onSaveAsStart?: (config: TaktikBoardConfig) => void;
  onManualSave?: () => void;
  isManualSavedSuccess?: boolean;
  embedded?: boolean;
}

type FormationPosition = TaktikPositionSlot;

const DEFAULT_BALL_POS = { x: 50, y: 50 };
const MAX_BENCH_PLAYERS = 5;

const LEGACY_GERMAN_TERM_MAP: Record<string, { role: string; label: string }> = {
  LWB: { role: 'LM', label: 'Linker Flügelspieler' },
  RWB: { role: 'RM', label: 'Rechter Flügelspieler' },
  '8er-L': { role: 'ZM (L)', label: 'Zentrales Mittelfeld (Links)' },
  '8er-R': { role: 'ZM (R)', label: 'Zentrales Mittelfeld (Rechts)' },
  '6er-L': { role: 'DM (L)', label: 'Defensives Mittelfeld (Links)' },
  '6er-R': { role: 'DM (R)', label: 'Defensives Mittelfeld (Rechts)' },
  '6er': { role: 'DM', label: 'Defensives Mittelfeld' },
  '8er': { role: 'ZM', label: 'Zentrales Mittelfeld' },
  '10er': { role: 'ZOM', label: 'Offensives Mittelfeld' },
  OM: { role: 'ZOM', label: 'Zentrales Offensives Mittelfeld' },
  'ST-L': { role: 'ST (L)', label: 'Stürmer (Links)' },
  'ST-R': { role: 'ST (R)', label: 'Stürmer (Rechts)' },
  'IV-L': { role: 'IV (L)', label: 'Linker Innenverteidiger' },
  'IV-R': { role: 'IV (R)', label: 'Rechter Innenverteidiger' },
  LIV: { role: 'IV (L)', label: 'Linker Innenverteidiger' },
  RIV: { role: 'IV (R)', label: 'Rechter Innenverteidiger' },
  LF: { role: 'LA', label: 'Linksaußen' },
  LS: { role: 'RA', label: 'Rechtsaußen' },
};

const GERMAN_POSITION_PRESETS: Array<{ role: string; label: string }> = [
  { role: 'TW', label: 'Torwart' },
  { role: 'LV', label: 'Linker Verteidiger' },
  { role: 'IV (L)', label: 'Linker Innenverteidiger' },
  { role: 'ZIV', label: 'Zentraler Innenverteidiger' },
  { role: 'IV (R)', label: 'Rechter Innenverteidiger' },
  { role: 'RV', label: 'Rechter Verteidiger' },
  { role: 'DM', label: 'Defensives Mittelfeld' },
  { role: 'ZM', label: 'Zentrales Mittelfeld' },
  { role: 'ZM (L)', label: 'Zentrales Mittelfeld (Links)' },
  { role: 'ZM (R)', label: 'Zentrales Mittelfeld (Rechts)' },
  { role: 'ZOM', label: 'Offensives Mittelfeld' },
  { role: 'LM', label: 'Linkes Mittelfeld' },
  { role: 'RM', label: 'Rechtes Mittelfeld' },
  { role: 'LA', label: 'Linksaußen' },
  { role: 'MS', label: 'Mittelstürmer' },
  { role: 'RA', label: 'Rechtsaußen' },
  { role: 'ST (L)', label: 'Stürmer (Links)' },
  { role: 'ST (R)', label: 'Stürmer (Rechts)' },
];

const normalizeGermanSlots = (slots: FormationPosition[]): FormationPosition[] =>
  slots.map((slot) => {
    if (slot.isCustomTerm) return slot;
    const mapped = LEGACY_GERMAN_TERM_MAP[slot.role];
    if (!mapped) return slot;
    return {
      ...slot,
      role: mapped.role,
      label: mapped.label,
    };
  });

const FORMATIONS: Record<string, { name: string; positions: FormationPosition[] }> = {
  '4-3-3': {
    name: '4-3-3 Offensiv (Standard TG Hilgen C1)',
    positions: [
      { id: 'pos-1', role: 'TW', label: 'Torwart', x: 50, y: 88, assignedPlayerId: 'p1' },
      { id: 'pos-2', role: 'LV', label: 'Linker Verteidiger', x: 15, y: 70, assignedPlayerId: 'p5' },
      { id: 'pos-3', role: 'IV (L)', label: 'Linker Innenverteidiger', x: 38, y: 72, assignedPlayerId: 'p2' },
      { id: 'pos-4', role: 'IV (R)', label: 'Rechter Innenverteidiger', x: 62, y: 72, assignedPlayerId: 'p4' },
      { id: 'pos-5', role: 'RV', label: 'Rechter Verteidiger', x: 85, y: 70, assignedPlayerId: 'p3' },
      { id: 'pos-6', role: 'DM', label: 'Defensives Mittelfeld', x: 50, y: 52, assignedPlayerId: 'p6' },
      { id: 'pos-7', role: 'ZM (L)', label: 'Zentrales Mittelfeld (Links)', x: 32, y: 40, assignedPlayerId: 'p8' },
      { id: 'pos-8', role: 'ZM (R)', label: 'Zentrales Mittelfeld (Rechts)', x: 68, y: 40, assignedPlayerId: 'p10' },
      { id: 'pos-9', role: 'LA', label: 'Linksaußen', x: 20, y: 20, assignedPlayerId: 'p7' },
      { id: 'pos-10', role: 'MS', label: 'Mittelstürmer', x: 50, y: 15, assignedPlayerId: 'p9' },
      { id: 'pos-11', role: 'RA', label: 'Rechtsaußen', x: 80, y: 20, assignedPlayerId: 'p11' },
    ],
  },
  '4-2-3-1': {
    name: '4-2-3-1 Kompakt',
    positions: [
      { id: 'pos-1', role: 'TW', label: 'Torwart', x: 50, y: 88, assignedPlayerId: 'p1' },
      { id: 'pos-2', role: 'LV', label: 'Linker Verteidiger', x: 15, y: 70, assignedPlayerId: 'p5' },
      { id: 'pos-3', role: 'IV (L)', label: 'Linker Innenverteidiger', x: 38, y: 72, assignedPlayerId: 'p2' },
      { id: 'pos-4', role: 'IV (R)', label: 'Rechter Innenverteidiger', x: 62, y: 72, assignedPlayerId: 'p4' },
      { id: 'pos-5', role: 'RV', label: 'Rechter Verteidiger', x: 85, y: 70, assignedPlayerId: 'p3' },
      { id: 'pos-6', role: 'DM (L)', label: 'Defensives Mittelfeld (Links)', x: 35, y: 55, assignedPlayerId: 'p6' },
      { id: 'pos-7', role: 'DM (R)', label: 'Defensives Mittelfeld (Rechts)', x: 65, y: 55, assignedPlayerId: 'p13' },
      { id: 'pos-8', role: 'LM', label: 'Linkes Mittelfeld', x: 20, y: 35, assignedPlayerId: 'p7' },
      { id: 'pos-9', role: 'ZOM', label: 'Zentrales Offensives Mittelfeld', x: 50, y: 34, assignedPlayerId: 'p10' },
      { id: 'pos-10', role: 'RM', label: 'Rechtes Mittelfeld', x: 80, y: 35, assignedPlayerId: 'p16' },
      { id: 'pos-11', role: 'MS', label: 'Mittelstürmer', x: 50, y: 16, assignedPlayerId: 'p9' },
    ],
  },
  '3-5-2': {
    name: '3-5-2 Zentrumsstark',
    positions: [
      { id: 'pos-1', role: 'TW', label: 'Torwart', x: 50, y: 88, assignedPlayerId: 'p1' },
      { id: 'pos-2', role: 'IV (L)', label: 'Linker Innenverteidiger', x: 25, y: 72, assignedPlayerId: 'p5' },
      { id: 'pos-3', role: 'ZIV', label: 'Zentraler Innenverteidiger', x: 50, y: 73, assignedPlayerId: 'p2' },
      { id: 'pos-4', role: 'IV (R)', label: 'Rechter Innenverteidiger', x: 75, y: 72, assignedPlayerId: 'p4' },
      { id: 'pos-5', role: 'LM', label: 'Linker Flügelspieler', x: 14, y: 48, assignedPlayerId: 'p7' },
      { id: 'pos-6', role: 'DM', label: 'Defensives Mittelfeld', x: 50, y: 54, assignedPlayerId: 'p6' },
      { id: 'pos-7', role: 'ZM (L)', label: 'Zentrales Mittelfeld (Links)', x: 35, y: 40, assignedPlayerId: 'p8' },
      { id: 'pos-8', role: 'ZM (R)', label: 'Zentrales Mittelfeld (Rechts)', x: 65, y: 40, assignedPlayerId: 'p10' },
      { id: 'pos-9', role: 'RM', label: 'Rechter Flügelspieler', x: 86, y: 48, assignedPlayerId: 'p19' },
      { id: 'pos-10', role: 'ST (L)', label: 'Stürmer (Links)', x: 38, y: 18, assignedPlayerId: 'p11' },
      { id: 'pos-11', role: 'ST (R)', label: 'Stürmer (Rechts)', x: 62, y: 18, assignedPlayerId: 'p9' },
    ],
  },
};

export const DEFAULT_TAKTIK_CONFIG: TaktikBoardConfig = {
  formationKey: '4-3-3',
  positions: FORMATIONS['4-3-3'].positions,
  substitutePlayerIds: [],
  ball: DEFAULT_BALL_POS,
};

const sanitizeSubstituteIds = (
  rawIds: string[] | undefined,
  currentPositions: FormationPosition[],
  validIds: Set<string>
): string[] => {
  if (!Array.isArray(rawIds)) return [];
  const startelfIds = new Set(
    currentPositions.map((pos) => pos.assignedPlayerId).filter((id): id is string => Boolean(id))
  );
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const id of rawIds) {
    if (!id || !validIds.has(id) || startelfIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    cleaned.push(id);
    if (cleaned.length >= MAX_BENCH_PLAYERS) break;
  }
  return cleaned;
};

export const TaktiktafelView: React.FC<TaktiktafelViewProps> = ({
  players,
  events = [],
  userRole = 'guest',
  savedTaktik,
  onUpdateTaktik,
  onSaveAsStart,
  onManualSave,
  isManualSavedSuccess,
  embedded = false,
}) => {
  const canEdit = userRole === 'admin' || userRole === 'trainer' || userRole === 'admin2';
  const validPlayerIds = useMemo(() => new Set(players.map((p) => p.id)), [players]);

  const initialPositions =
    Array.isArray(savedTaktik?.positions) && savedTaktik.positions.length > 0
      ? normalizeGermanSlots(savedTaktik.positions)
      : FORMATIONS['4-3-3'].positions;

  const [selectedFormationKey, setSelectedFormationKey] = useState<string>(
    savedTaktik?.formationKey && FORMATIONS[savedTaktik.formationKey]
      ? savedTaktik.formationKey
      : '4-3-3'
  );
  const [positions, setPositions] = useState<FormationPosition[]>(initialPositions);
  const [substitutePlayerIds, setSubstitutePlayerIds] = useState<string[]>(() =>
    sanitizeSubstituteIds(savedTaktik?.substitutePlayerIds, initialPositions, validPlayerIds)
  );
  const [ballPos, setBallPos] = useState<{ x: number; y: number }>(
    savedTaktik?.ball || DEFAULT_BALL_POS
  );

  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [isEditingSlotTerms, setIsEditingSlotTerms] = useState<boolean>(false);
  const [justSavedStart, setJustSavedStart] = useState(false);

  const [customStandard, setCustomStandard] = useState<{
    formationKey: string;
    positions: FormationPosition[];
  } | null>(() =>
    savedTaktik?.standardFormationKey &&
    Array.isArray(savedTaktik?.standardPositions) &&
    savedTaktik.standardPositions.length > 0
      ? {
          formationKey: savedTaktik.standardFormationKey,
          positions: normalizeGermanSlots(savedTaktik.standardPositions),
        }
      : null
  );

  // Mouse & Touch Drag and Drop State ('__BALL__' represents dragging the soccer ball)
  const [draggingSlotId, setDraggingSlotId] = useState<string | null>(null);
  const [draggedBenchPlayerId, setDraggedBenchPlayerId] = useState<string | null>(null);
  const [dropTargetSlotId, setDropTargetSlotId] = useState<string | null>(null);
  const draggingSlotIdRef = useRef<string | null>(null);
  draggingSlotIdRef.current = draggingSlotId;
  const pitchRef = useRef<HTMLDivElement>(null);
  const latestPositionsRef = useRef<FormationPosition[]>(positions);
  latestPositionsRef.current = positions;
  const latestSubstitutesRef = useRef<string[]>(substitutePlayerIds);
  latestSubstitutesRef.current = substitutePlayerIds;
  const latestBallPosRef = useRef<{ x: number; y: number }>(ballPos);
  latestBallPosRef.current = ballPos;

  // Keep synced when savedTaktik loads from IndexedDB / Firestore Cloud (while not dragging)
  useEffect(() => {
    if (!savedTaktik || draggingSlotIdRef.current) return;
    if (savedTaktik.formationKey && FORMATIONS[savedTaktik.formationKey]) {
      setSelectedFormationKey(savedTaktik.formationKey);
    }
    const resolvedPositions =
      Array.isArray(savedTaktik.positions) && savedTaktik.positions.length > 0
        ? normalizeGermanSlots(savedTaktik.positions)
        : latestPositionsRef.current;
    if (Array.isArray(savedTaktik.positions) && savedTaktik.positions.length > 0) {
      setPositions(resolvedPositions);
    }
    if (Array.isArray(savedTaktik.substitutePlayerIds)) {
      setSubstitutePlayerIds(
        sanitizeSubstituteIds(savedTaktik.substitutePlayerIds, resolvedPositions, validPlayerIds)
      );
    }
    if (savedTaktik.ball) {
      setBallPos(savedTaktik.ball);
    }
    if (
      savedTaktik.standardFormationKey &&
      Array.isArray(savedTaktik.standardPositions) &&
      savedTaktik.standardPositions.length > 0
    ) {
      setCustomStandard({
        formationKey: savedTaktik.standardFormationKey,
        positions: normalizeGermanSlots(savedTaktik.standardPositions),
      });
    }
  }, [savedTaktik, validPlayerIds]);

  const emitConfigUpdate = (
    nextFormationKey: string,
    nextPositions: FormationPosition[],
    overrideStandard?: { formationKey: string; positions: FormationPosition[] },
    overrideBall?: { x: number; y: number },
    overrideSubstitutes?: string[]
  ) => {
    if (!canEdit || !onUpdateTaktik) return;
    const activeStd = overrideStandard || customStandard;
    const resolvedSubs = sanitizeSubstituteIds(
      overrideSubstitutes ?? latestSubstitutesRef.current,
      nextPositions,
      validPlayerIds
    );
    onUpdateTaktik({
      formationKey: nextFormationKey,
      positions: nextPositions,
      substitutePlayerIds: resolvedSubs,
      ball: overrideBall || latestBallPosRef.current,
      ...(activeStd
        ? {
            standardFormationKey: activeStd.formationKey,
            standardPositions: activeStd.positions,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleSelectFormation = (key: string) => {
    const nextPositions = FORMATIONS[key].positions;
    const nextSubs = sanitizeSubstituteIds(
      latestSubstitutesRef.current,
      nextPositions,
      validPlayerIds
    );
    setSelectedFormationKey(key);
    setPositions(nextPositions);
    setSubstitutePlayerIds(nextSubs);
    setActiveSlotId(null);
    setIsEditingSlotTerms(false);
    setDraggingSlotId(null);
    emitConfigUpdate(key, nextPositions, undefined, undefined, nextSubs);
  };

  const handleResetFormation = () => {
    const activeStd =
      savedTaktik?.standardFormationKey &&
      Array.isArray(savedTaktik?.standardPositions) &&
      savedTaktik.standardPositions.length > 0
        ? {
            formationKey: savedTaktik.standardFormationKey,
            positions: savedTaktik.standardPositions,
          }
        : customStandard;

    const nextKey =
      activeStd && FORMATIONS[activeStd.formationKey]
        ? activeStd.formationKey
        : selectedFormationKey;
    const nextPositions =
      activeStd && activeStd.positions.length > 0
        ? activeStd.positions.map((pos) => ({ ...pos }))
        : FORMATIONS[nextKey].positions.map((pos) => ({ ...pos }));
    const nextSubs = sanitizeSubstituteIds(
      latestSubstitutesRef.current,
      nextPositions,
      validPlayerIds
    );

    setSelectedFormationKey(nextKey);
    setPositions(nextPositions);
    setSubstitutePlayerIds(nextSubs);
    setBallPos(DEFAULT_BALL_POS);
    setActiveSlotId(null);
    setIsEditingSlotTerms(false);
    setDraggingSlotId(null);
    emitConfigUpdate(nextKey, nextPositions, activeStd || undefined, DEFAULT_BALL_POS, nextSubs);
  };

  const handleClearBoard = () => {
    const clearedPositions = latestPositionsRef.current.map((pos) => ({
      ...pos,
      assignedPlayerId: undefined,
    }));
    setPositions(clearedPositions);
    setSubstitutePlayerIds([]);
    setActiveSlotId(null);
    setIsEditingSlotTerms(false);
    setDraggingSlotId(null);
    emitConfigUpdate(selectedFormationKey, clearedPositions, undefined, undefined, []);
  };

  const handleSaveCurrentAsStart = () => {
    const clonedPositions = latestPositionsRef.current.map((pos) => ({ ...pos }));
    const nextSubs = sanitizeSubstituteIds(
      latestSubstitutesRef.current,
      clonedPositions,
      validPlayerIds
    );
    const nextStd = {
      formationKey: selectedFormationKey,
      positions: clonedPositions,
    };
    setCustomStandard(nextStd);
    const config: TaktikBoardConfig = {
      formationKey: selectedFormationKey,
      positions: clonedPositions,
      substitutePlayerIds: nextSubs,
      ball: latestBallPosRef.current,
      standardFormationKey: selectedFormationKey,
      standardPositions: clonedPositions,
      updatedAt: new Date().toISOString(),
    };
    if (onSaveAsStart) {
      onSaveAsStart(config);
    } else if (onUpdateTaktik) {
      onUpdateTaktik(config);
    }
    setJustSavedStart(true);
    setTimeout(() => setJustSavedStart(false), 2500);
  };

  // Single-selection rule: Once a player is assigned onto the pitch, they CANNOT be selected a second time onto another slot
  const handleAssignPlayer = (slotId: string, playerId: string) => {
    if (!canEdit) return;
    const current = latestPositionsRef.current;
    const alreadyOnPitchSlot = current.find(
      (p) => p.assignedPlayerId === playerId && p.id !== slotId
    );
    if (alreadyOnPitchSlot) {
      // Do not allow duplicate selection onto a second position; highlight current slot instead
      setActiveSlotId(alreadyOnPitchSlot.id);
      return;
    }

    const nextPositions = current.map((pos) =>
      pos.id === slotId ? { ...pos, assignedPlayerId: playerId } : pos
    );
    const nextSubs = latestSubstitutesRef.current.filter((id) => id !== playerId);
    setPositions(nextPositions);
    setSubstitutePlayerIds(nextSubs);
    setActiveSlotId(slotId);
    emitConfigUpdate(selectedFormationKey, nextPositions, undefined, undefined, nextSubs);
  };

  const handleUnassignPitchPlayer = (playerId: string) => {
    if (!canEdit) return;
    const nextPositions = latestPositionsRef.current.map((pos) =>
      pos.assignedPlayerId === playerId ? { ...pos, assignedPlayerId: undefined } : pos
    );
    setPositions(nextPositions);
    emitConfigUpdate(selectedFormationKey, nextPositions);
  };

  const handleAddToBench = (playerId: string) => {
    if (!canEdit) return;
    const isOnPitch = latestPositionsRef.current.some((pos) => pos.assignedPlayerId === playerId);
    if (isOnPitch) return;
    const currentSubs = latestSubstitutesRef.current;
    if (currentSubs.includes(playerId) || currentSubs.length >= MAX_BENCH_PLAYERS) return;
    const nextSubs = [...currentSubs, playerId];
    setSubstitutePlayerIds(nextSubs);
    emitConfigUpdate(selectedFormationKey, latestPositionsRef.current, undefined, undefined, nextSubs);
  };

  const handleRemoveFromBench = (playerId: string) => {
    if (!canEdit) return;
    const nextSubs = latestSubstitutesRef.current.filter((id) => id !== playerId);
    setSubstitutePlayerIds(nextSubs);
    emitConfigUpdate(selectedFormationKey, latestPositionsRef.current, undefined, undefined, nextSubs);
  };

  const handleUpdateSlotTerm = (
    slotId: string,
    updates: { role?: string; label?: string }
  ) => {
    if (!canEdit) return;
    const current = latestPositionsRef.current;
    const nextPositions = current.map((pos) =>
      pos.id === slotId
        ? {
            ...pos,
            ...(updates.role !== undefined ? { role: updates.role } : {}),
            ...(updates.label !== undefined ? { label: updates.label } : {}),
            isCustomTerm: true,
          }
        : pos
    );
    setPositions(nextPositions);
    emitConfigUpdate(selectedFormationKey, nextPositions);
  };

  const findClosestSlotId = (clientX: number, clientY: number): string | null => {
    if (!pitchRef.current || latestPositionsRef.current.length === 0) return null;
    const rect = pitchRef.current.getBoundingClientRect();
    const pctX = ((clientX - rect.left) / rect.width) * 100;
    const pctY = ((clientY - rect.top) / rect.height) * 100;

    let bestId: string | null = null;
    let bestDist = Infinity;
    for (const pos of latestPositionsRef.current) {
      const dx = pos.x - pctX;
      const dy = pos.y - pctY;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestDist) {
        bestDist = d2;
        bestId = pos.id;
      }
    }
    return bestId;
  };

  const handlePitchDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const nearest = findClosestSlotId(e.clientX, e.clientY);
    if (nearest !== dropTargetSlotId) {
      setDropTargetSlotId(nearest);
    }
  };

  const handlePitchDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const playerId = e.dataTransfer.getData('text/plain') || draggedBenchPlayerId;
    const targetSlotId = dropTargetSlotId || findClosestSlotId(e.clientX, e.clientY);
    if (playerId && targetSlotId) {
      handleAssignPlayer(targetSlotId, playerId);
    }
    setDraggedBenchPlayerId(null);
    setDropTargetSlotId(null);
  };

  // Pointer Down on Token or Ball: start dragging
  const handlePointerDown = (e: React.PointerEvent, slotId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingSlotId(slotId);
    if (slotId !== '__BALL__') {
      setActiveSlotId(slotId);
    }
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignored
    }
  };

  // Pointer Move on Pitch or Token: smoothly drag player or ball
  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingSlotId || !pitchRef.current) return;
    e.preventDefault();

    const rect = pitchRef.current.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;

    const clampedX = Math.max(7, Math.min(93, Math.round(rawX)));
    const clampedY = Math.max(7, Math.min(93, Math.round(rawY)));

    if (draggingSlotId === '__BALL__') {
      setBallPos({ x: clampedX, y: clampedY });
      return;
    }

    setPositions((prev) =>
      prev.map((slot) =>
        slot.id === draggingSlotId ? { ...slot, x: clampedX, y: clampedY } : slot
      )
    );
  };

  // Pointer Up: finish dragging and persist latest layout
  const handlePointerUp = (e: React.PointerEvent) => {
    if (draggingSlotId) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId);
      } catch {
        // ignored
      }
      const finishedBall = draggingSlotId === '__BALL__';
      setDraggingSlotId(null);
      emitConfigUpdate(
        selectedFormationKey,
        latestPositionsRef.current,
        undefined,
        finishedBall ? latestBallPosRef.current : undefined
      );
    }
  };

  const activeSlot = positions.find((p) => p.id === activeSlotId);
  const activeSlotAssignedPlayer = activeSlot?.assignedPlayerId
    ? players.find((p) => p.id === activeSlot.assignedPlayerId)
    : undefined;

  // Sort ALL players strictly by jersey number (#Nr) ascending
  const sortedPlayersByNumber = useMemo(
    () =>
      [...players].sort(
        (a, b) =>
          (Number(a.number) || 999) - (Number(b.number) || 999) ||
          a.firstName.localeCompare(b.firstName, 'de')
      ),
    [players]
  );

  // Map assigned playerId -> pitch slot
  const assignedSlotByPlayerId = useMemo(() => {
    const map = new Map<string, FormationPosition>();
    for (const pos of positions) {
      if (pos.assignedPlayerId && !map.has(pos.assignedPlayerId)) {
        map.set(pos.assignedPlayerId, pos);
      }
    }
    return map;
  }, [positions]);

  const benchIdSet = useMemo(() => new Set(substitutePlayerIds), [substitutePlayerIds]);

  // 3 sections sorted by jersey number (#Nr):
  // 1. Startelf (players placed on pitch)
  // 2. Ersatzbank (max 5 bench players)
  // 3. Nicht nominiert (remaining unassigned players)
  const startelfPlayers = useMemo(
    () => sortedPlayersByNumber.filter((p) => assignedSlotByPlayerId.has(p.id)),
    [sortedPlayersByNumber, assignedSlotByPlayerId]
  );

  const benchPlayers = useMemo(
    () =>
      sortedPlayersByNumber.filter(
        (p) => !assignedSlotByPlayerId.has(p.id) && benchIdSet.has(p.id)
      ),
    [sortedPlayersByNumber, assignedSlotByPlayerId, benchIdSet]
  );

  const nonNominatedPlayers = useMemo(
    () =>
      sortedPlayersByNumber.filter(
        (p) => !assignedSlotByPlayerId.has(p.id) && !benchIdSet.has(p.id)
      ),
    [sortedPlayersByNumber, assignedSlotByPlayerId, benchIdSet]
  );

  if (userRole === 'guest') {
    return (
      <div className="bg-white border border-slate-300 rounded-3xl p-8 text-center max-w-lg mx-auto my-8 space-y-3 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-amber-700" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Taktiktafel geschützt</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Die Taktiktafel und Aufstellung sind nur für angemeldete Mitglieder sichtbar.
        </p>
      </div>
    );
  }

  const headerInner = (
    <div className="relative z-10">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5 text-red-600" />
          </div>
          <div>
            {embedded ? (
              <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
                <span>Taktiktafel &amp; Aufstellung</span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Drag &amp; Drop · Sync mit Nominierung
                </span>
              </h2>
            ) : (
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex flex-wrap items-center gap-2">
                <span>Taktiktafel &amp; Aufstellung</span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                  🖱️ Drag &amp; Drop · Sync mit Nominierung
                </span>
              </h1>
            )}
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Startelf &amp; 5er-Ersatzbank taktisch planen — wird automatisch in die Spiel-Nominierung übernommen.
            </p>
          </div>
        </div>

          {/* Formation Picker, Reset & Always-Red Speichern */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
              {Object.keys(FORMATIONS).map((key) => (
                <button
                  key={key}
                  onClick={() => handleSelectFormation(key)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
                    selectedFormationKey === key
                      ? 'bg-red-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleResetFormation}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              title={
                customStandard
                  ? `Zur gespeicherten Standard-Taktik (${customStandard.formationKey}) zurückkehren`
                  : 'Auf Standardpositionen zurücksetzen'
              }
            >
              <RotateCcw className="w-3.5 h-3.5 text-red-600" />
              <span>Standard</span>
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={handleClearBoard}
                className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-800 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                title="Alle Spieler von der Taktiktafel & Bank entfernen"
              >
                <Eraser className="w-3.5 h-3.5 text-rose-600" />
                <span>Tafel leeren</span>
              </button>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={handleSaveCurrentAsStart}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs active:scale-95 whitespace-nowrap ${
                  justSavedStart
                    ? 'bg-red-700 text-white ring-2 ring-red-300'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
                title="Aktuelle Taktik & Aufstellung dauerhaft als neuen Standard setzen"
              >
                {justSavedStart ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-white" />
                    <span>Standard gesetzt! ✓</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5 text-white" />
                    <span>Als Standard</span>
                  </>
                )}
              </button>
            )}

            {!embedded && onManualSave && (
              <button
                type="button"
                onClick={onManualSave}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs active:scale-95 whitespace-nowrap ${
                  isManualSavedSuccess
                    ? 'bg-red-700 text-white ring-2 ring-red-300'
                    : 'bg-red-600 hover:bg-red-700 text-white'
                }`}
                title="Taktiktafel dauerhaft speichern"
              >
                {isManualSavedSuccess ? <Check className="w-3.5 h-3.5" /> : <Save className="w-3.5 h-3.5" />}
                <span>{isManualSavedSuccess ? 'Gespeichert! ✓' : 'Speichern'}</span>
              </button>
            )}

            {!embedded && (
              <SectionBannerEditButton sectionId="taktik" label="Taktiktafel & Aufstellung" />
            )}
          </div>
        </div>

        {/* Drag Helper Notice */}
        <div className="mt-4 pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 font-medium">
          <div className="flex items-center gap-2 text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
            <Move className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>
              <strong>Taktik &amp; Kaderplanung:</strong> Spieler &amp; Ball (⚽) frei verschieben · Aufgestellte Spieler wandern automatisch in die Startelf.
            </span>
          </div>
          {savedTaktik?.updatedAt && (
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              Startaufstellung aktiv · {new Date(savedTaktik.updatedAt).toLocaleDateString('de-DE')}
            </span>
          )}
          {draggingSlotId && (
            <span className="font-mono font-bold text-red-600 text-[11px]">
              {draggingSlotId === '__BALL__' ? 'Ball wird verschoben...' : 'Spieler wird verschoben...'}
            </span>
          )}
        </div>
    </div>
  );

  return (
    <div className="space-y-5">
      {embedded ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 shadow-sm">
          {headerInner}
        </div>
      ) : (
        <SectionBannerContainer
          sectionId="taktik"
          defaultBorderClass="border border-slate-300"
          className="bg-white rounded-3xl p-5 sm:p-6 shadow-sm"
        >
          {headerInner}
        </SectionBannerContainer>
      )}

      {/* Main Wider Pitch (8 cols) & Narrower Kaderzuordnung (4 cols) Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Cols: Slim Active Slot Strip ABOVE Expanded Soccer Field */}
        <div className="lg:col-span-8 bg-white border border-slate-300 rounded-3xl p-3 sm:p-5 shadow-sm relative overflow-hidden space-y-3">
          {/* Slim Horizontal Strip: Ausgewählte Position directly above Pitch */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2 transition-all">
            {activeSlot ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 shrink-0">
                      Ausgewählte Position:
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-mono font-black shrink-0">
                      {activeSlot.role || 'POS'}
                    </span>
                    <span className="font-bold text-slate-900 truncate">{activeSlot.label}</span>
                    <span className="text-slate-400">·</span>
                    <span className="font-bold text-red-700 truncate">
                      {activeSlotAssignedPlayer
                        ? `#${activeSlotAssignedPlayer.number} ${activeSlotAssignedPlayer.firstName}`
                        : 'Frei'}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
                      X:{activeSlot.x}% · Y:{activeSlot.y}%
                    </span>
                    {canEdit && activeSlotAssignedPlayer && (
                      <button
                        type="button"
                        onClick={() => handleUnassignPitchPlayer(activeSlotAssignedPlayer.id)}
                        className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold flex items-center gap-1 transition-colors"
                        title="Spieler von dieser Position entfernen"
                      >
                        <X className="w-3 h-3" />
                        <span>Entfernen</span>
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setIsEditingSlotTerms((prev) => !prev)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 transition-colors ${
                          isEditingSlotTerms
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                        title="Positionskürzel & Bezeichnung anpassen"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span>{isEditingSlotTerms ? 'Fertig' : 'Position ändern'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {canEdit && isEditingSlotTerms && (
                  <div className="pt-2 border-t border-slate-200 space-y-2">
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                      <div>
                        <input
                          type="text"
                          value={activeSlot.role}
                          maxLength={12}
                          onChange={(e) =>
                            handleUpdateSlotTerm(activeSlot.id, { role: e.target.value })
                          }
                          placeholder="Kürzel (z.B. ZM)"
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-black font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-3">
                        <input
                          type="text"
                          value={activeSlot.label}
                          maxLength={40}
                          onChange={(e) =>
                            handleUpdateSlotTerm(activeSlot.id, { label: e.target.value })
                          }
                          placeholder="Bezeichnung (z.B. Zentrales Mittelfeld)"
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {GERMAN_POSITION_PRESETS.map((preset) => (
                        <button
                          key={preset.role}
                          type="button"
                          onClick={() =>
                            handleUpdateSlotTerm(activeSlot.id, {
                              role: preset.role,
                              label: preset.label,
                            })
                          }
                          title={preset.label}
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold border transition-colors ${
                            activeSlot.role === preset.role
                              ? 'bg-red-600 text-white border-red-600'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-red-300 hover:bg-red-50'
                          }`}
                        >
                          {preset.role}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Ausgewählte Position:
                  </span>
                  <span className="font-medium text-slate-500">
                    Auf eine Position auf dem Spielfeld klicken, um sie zuzuweisen oder anzupassen.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Expanded Pitch Container with authentic grass pattern & lines */}
          <div
            ref={pitchRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            onDragOver={handlePitchDragOver}
            onDragLeave={() => setDropTargetSlotId(null)}
            onDrop={handlePitchDrop}
            className={`relative w-full aspect-[4/5] sm:aspect-[4/4.6] max-w-4xl mx-auto rounded-2xl overflow-hidden bg-gradient-to-b from-emerald-800 via-emerald-700 to-emerald-900 border-2 ${
              draggedBenchPlayerId ? 'border-amber-400 ring-2 ring-amber-300/40' : 'border-emerald-500/40'
            } shadow-inner select-none touch-none ${
              draggingSlotId ? 'cursor-grabbing' : 'cursor-default'
            }`}
          >
            {/* Field Stripes */}
            <div className="absolute inset-0 flex flex-col pointer-events-none opacity-20">
              {Array.from({ length: 10 }).map((_, i) => (
                <div
                  key={i}
                  className={`flex-1 ${i % 2 === 0 ? 'bg-black/15' : 'bg-white/10'}`}
                />
              ))}
            </div>

            {/* White Pitch Markings */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none stroke-white/60"
              strokeWidth="2"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Outer boundary */}
              <rect x="20" y="20" width="calc(100% - 40px)" height="calc(100% - 40px)" />
              {/* Center Line */}
              <line x1="20" y1="50%" x2="calc(100% - 20px)" y2="50%" />
              {/* Center Circle */}
              <circle cx="50%" cy="50%" r="54" />
              <circle cx="50%" cy="50%" r="3" fill="white" />
              {/* Top Penalty Area (Opponent) */}
              <rect x="24%" y="20" width="52%" height="80" />
              <rect x="36%" y="20" width="28%" height="30" />
              {/* Bottom Penalty Area (Our Goal) */}
              <rect x="24%" y="calc(100% - 100px)" width="52%" height="80" />
              <rect x="36%" y="calc(100% - 50px)" width="28%" height="30" />
              {/* Penalty Spot */}
              <circle cx="50%" cy="calc(100% - 58px)" r="3" fill="white" />
            </svg>

            {/* Interactive Soccer Ball Marker (Draggable) */}
            <div
              onPointerDown={(e) => handlePointerDown(e, '__BALL__')}
              style={{
                left: `${ballPos.x}%`,
                top: `${ballPos.y}%`,
                transition:
                  draggingSlotId === '__BALL__'
                    ? 'none'
                    : 'left 0.15s ease-out, top 0.15s ease-out',
              }}
              title="Fußball verschieben"
              className={`absolute -translate-x-1/2 -translate-y-1/2 z-35 w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white border-2 border-slate-900 shadow-lg flex items-center justify-center text-base sm:text-lg select-none ${
                draggingSlotId === '__BALL__'
                  ? 'scale-125 cursor-grabbing ring-4 ring-amber-300'
                  : 'cursor-grab hover:scale-115'
              }`}
            >
              <span aria-hidden="true" className="pointer-events-none leading-none">
                ⚽
              </span>
            </div>

            {/* Interactive Player Position Tokens on Pitch */}
            {positions.map((slot) => {
              const assignedPlayer = players.find((p) => p.id === slot.assignedPlayerId);
              const isSelected = activeSlotId === slot.id;
              const isDragging = draggingSlotId === slot.id;
              const isDropTarget = dropTargetSlotId === slot.id && Boolean(draggedBenchPlayerId);

              return (
                <div
                  key={slot.id}
                  onPointerDown={(e) => handlePointerDown(e, slot.id)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setDropTargetSlotId(slot.id);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const playerId = e.dataTransfer.getData('text/plain') || draggedBenchPlayerId;
                    if (playerId) {
                      handleAssignPlayer(slot.id, playerId);
                    }
                    setDraggedBenchPlayerId(null);
                    setDropTargetSlotId(null);
                  }}
                  style={{
                    left: `${slot.x}%`,
                    top: `${slot.y}%`,
                    transition:
                      isDragging
                        ? 'none'
                        : 'transform 0.15s ease-out, left 0.1s ease-out, top 0.1s ease-out',
                  }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group select-none ${
                    isDragging
                      ? 'scale-120 z-40 cursor-grabbing drop-shadow-2xl'
                      : isDropTarget
                      ? 'scale-120 z-35 drop-shadow-2xl'
                      : isSelected
                      ? 'scale-110 z-30 cursor-grab drop-shadow-lg'
                      : 'hover:scale-110 z-20 cursor-grab hover:z-25'
                  }`}
                >
                  <div
                    className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center font-black font-mono text-xs sm:text-sm text-white shadow-xl transition-all overflow-hidden relative ${
                      !assignedPlayer
                        ? isDropTarget
                          ? 'bg-amber-500/40 border-[3px] border-dashed border-amber-300 ring-4 ring-amber-400/50'
                          : isSelected
                          ? 'bg-slate-900/75 border-[3px] border-dashed border-amber-400 ring-4 ring-amber-300/60'
                          : 'bg-slate-900/55 border-2 border-dashed border-white/80'
                        : isDragging
                        ? 'bg-slate-900 border-[3px] border-red-500 ring-4 ring-amber-400 shadow-2xl'
                        : isDropTarget
                        ? 'bg-slate-900 border-[3px] border-amber-400 ring-4 ring-red-600'
                        : isSelected
                        ? 'bg-slate-900 border-[3px] border-red-600 ring-4 ring-amber-300/80'
                        : 'bg-slate-900 border-[3px] border-red-600 ring-2 ring-white/85'
                    }`}
                  >
                    {assignedPlayer?.photoUrl ? (
                      <img
                        src={assignedPlayer.photoUrl}
                        alt={assignedPlayer.firstName}
                        className="w-full h-full object-cover pointer-events-none"
                      />
                    ) : (
                      <span className="text-white font-black font-mono text-xs sm:text-sm">
                        {assignedPlayer ? `#${assignedPlayer.number}` : slot.role}
                      </span>
                    )}
                  </div>

                  <div
                    className={`mt-1 px-2 py-0.5 rounded-md backdrop-blur-sm border shadow-md text-[10px] sm:text-[11px] font-black text-white whitespace-nowrap transition-colors flex items-center gap-1 ${
                      !assignedPlayer
                        ? isSelected || isDropTarget
                          ? 'bg-slate-900/90 border-amber-400 text-amber-200'
                          : 'bg-slate-900/65 border-white/40 text-white/90'
                        : isDragging || isDropTarget
                        ? 'bg-red-900 border-amber-400 text-amber-100'
                        : isSelected
                        ? 'bg-slate-950/95 border-amber-400 text-amber-200'
                        : 'bg-slate-950/90 border-red-600/80 group-hover:bg-red-950'
                    }`}
                  >
                    <span className="px-1 py-0.2 rounded bg-red-600/90 text-white font-mono text-[9px] font-black">
                      {slot.role || 'POS'}
                    </span>
                    <span>
                      {assignedPlayer
                        ? `#${assignedPlayer.number} ${assignedPlayer.firstName}`
                        : 'Frei'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-center text-xs text-slate-500 font-medium flex items-center justify-center gap-1.5">
            <Move className="w-3.5 h-3.5 text-slate-400" />
            <span>Position auf dem Feld anklicken und Spieler rechts auswählen oder per Drag &amp; Drop auf den Platz ziehen.</span>
          </p>
        </div>

        {/* Right 4 Cols: Narrower Kaderzuordnung divided into Startelf -> Ersatzbank (max 5) -> Nicht nominiert */}
        <div className="lg:col-span-4 bg-white border border-slate-300 rounded-3xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
            <div>
              <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                Kaderzuordnung ({players.length})
              </h3>
              <p className="text-[10px] text-slate-500">
                Nach Trikotnummer (#) · In Nominierung synchron
              </p>
            </div>
            <span className="text-[10px] font-black px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-mono">
              {startelfPlayers.length}/11 + {benchPlayers.length}/{MAX_BENCH_PLAYERS}
            </span>
          </div>

          <div className="max-h-[720px] overflow-y-auto space-y-3 pr-1">
            {/* SECTION 1: STARTELF (Players placed on Pitch — Red, locked against 2nd selection) */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-red-700 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-red-600 inline-block" />
                  Startelf ({startelfPlayers.length}/11)
                </span>
                <span className="text-[9.5px] font-semibold text-red-600">
                  Auf dem Spielfeld
                </span>
              </div>

              {startelfPlayers.length === 0 ? (
                <div className="p-2.5 rounded-xl border border-dashed border-red-200 bg-red-50/40 text-[11px] text-slate-500 text-center">
                  Noch kein Spieler auf dem Spielfeld platziert.
                </div>
              ) : (
                <div className="space-y-1">
                  {startelfPlayers.map((p) => {
                    const assignedSlot = assignedSlotByPlayerId.get(p.id);
                    const starVal = formatStarRatingValue(
                      computePlayerCombinedPerformanceRating(p, events).rating
                    );
                    return (
                      <div
                        key={p.id}
                        draggable={false}
                        onClick={() => assignedSlot && setActiveSlotId(assignedSlot.id)}
                        title="Bereits in der Startelf — nicht erneut wählbar (erst entfernen)"
                        className="w-full p-2 rounded-xl border border-red-300 bg-red-50/90 text-left text-xs flex items-center justify-between gap-2 cursor-default select-none"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-white border-2 border-red-600 flex items-center justify-center font-bold text-red-700 font-mono text-[10px] overflow-hidden shrink-0">
                            {p.photoUrl ? (
                              <img
                                src={p.photoUrl}
                                alt={p.firstName}
                                className="w-full h-full object-cover pointer-events-none"
                              />
                            ) : (
                              <span>#{p.number}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="font-extrabold text-red-950 truncate text-[11.5px]">
                                #{p.number} {p.firstName} {p.lastName}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[9.5px] text-red-700/80 font-semibold">
                              <span>{p.position}</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5 text-amber-800 font-mono font-bold">
                                <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                                {starVal}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center gap-1">
                          <span className="px-1.5 py-0.5 rounded-md bg-red-600 text-white font-mono font-black text-[9.5px]">
                            {assignedSlot?.role}
                          </span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleUnassignPitchPlayer(p.id);
                              }}
                              className="p-1 rounded-md text-red-500 hover:text-red-800 hover:bg-red-100 transition-colors"
                              title="Aus Startelf entfernen"
                              aria-label={`${p.firstName} aus Startelf entfernen`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* DIVIDER LINE -> ERSATZBANK (5 Plätze) */}
            <div className="border-t-2 border-slate-200 pt-2.5 space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />
                  Ersatzbank ({benchPlayers.length}/{MAX_BENCH_PLAYERS})
                </span>
                <span className="text-[9.5px] font-semibold text-amber-700">
                  Max. {MAX_BENCH_PLAYERS} Spieler
                </span>
              </div>

              {benchPlayers.length === 0 ? (
                <div className="p-2.5 rounded-xl border border-dashed border-amber-200 bg-amber-50/40 text-[11px] text-slate-500 text-center">
                  Noch kein Spieler auf der Bank (unten &bdquo;+ Bank&ldquo; wählen).
                </div>
              ) : (
                <div className="space-y-1">
                  {benchPlayers.map((p) => {
                    const starVal = formatStarRatingValue(
                      computePlayerCombinedPerformanceRating(p, events).rating
                    );
                    const isBeingDragged = draggedBenchPlayerId === p.id;
                    return (
                      <div
                        key={p.id}
                        draggable={canEdit}
                        onDragStart={(e) => {
                          if (!canEdit) return;
                          setDraggedBenchPlayerId(p.id);
                          e.dataTransfer.setData('text/plain', p.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedBenchPlayerId(null);
                          setDropTargetSlotId(null);
                        }}
                        onClick={() => {
                          if (activeSlotId && canEdit) {
                            handleAssignPlayer(activeSlotId, p.id);
                          }
                        }}
                        className={`w-full p-2 rounded-xl border text-left text-xs flex items-center justify-between gap-2 transition-all ${
                          canEdit ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${
                          isBeingDragged
                            ? 'opacity-50 border-amber-500 bg-amber-50'
                            : 'bg-amber-50/70 border-amber-300 hover:border-amber-400'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-white border-2 border-amber-500 flex items-center justify-center font-bold text-amber-800 font-mono text-[10px] overflow-hidden shrink-0">
                            {p.photoUrl ? (
                              <img
                                src={p.photoUrl}
                                alt={p.firstName}
                                className="w-full h-full object-cover pointer-events-none"
                              />
                            ) : (
                              <span>#{p.number}</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-extrabold text-slate-900 truncate text-[11.5px]">
                              #{p.number} {p.firstName} {p.lastName}
                            </div>
                            <div className="flex items-center gap-1.5 text-[9.5px] text-slate-600 font-semibold">
                              <span>{p.position}</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5 text-amber-800 font-mono font-bold">
                                <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                                {starVal}
                              </span>
                            </div>
                          </div>
                        </div>

                        {canEdit && (
                          <div className="shrink-0 flex items-center gap-1">
                            {activeSlotId && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAssignPlayer(activeSlotId, p.id);
                                }}
                                className="px-1.5 py-0.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[9.5px]"
                                title="Auf ausgewählte Spielfeld-Position setzen"
                              >
                                + Feld
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRemoveFromBench(p.id);
                              }}
                              className="p-1 rounded-md text-amber-700 hover:text-rose-700 hover:bg-amber-100 transition-colors"
                              title="Von Ersatzbank entfernen"
                              aria-label={`${p.firstName} von Ersatzbank entfernen`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* DIVIDER LINE -> NICHT NOMINIERT (Rest, sorted by jersey number #Nr) */}
            <div className="border-t-2 border-slate-200 pt-2.5 space-y-1.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-400 inline-block" />
                  Nicht nominiert ({nonNominatedPlayers.length})
                </span>
                <span className="text-[9.5px] font-semibold text-slate-500">
                  Ziehen oder wählen
                </span>
              </div>

              {nonNominatedPlayers.length === 0 ? (
                <div className="p-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 text-[11px] text-slate-500 text-center">
                  Alle verfügbaren Spieler sind Startelf oder Bank zugeordnet.
                </div>
              ) : (
                <div className="space-y-1">
                  {nonNominatedPlayers.map((p) => {
                    const isBeingDragged = draggedBenchPlayerId === p.id;
                    const benchFull = benchPlayers.length >= MAX_BENCH_PLAYERS;
                    const starVal = formatStarRatingValue(
                      computePlayerCombinedPerformanceRating(p, events).rating
                    );

                    return (
                      <div
                        key={p.id}
                        draggable={canEdit}
                        onDragStart={(e) => {
                          if (!canEdit) return;
                          setDraggedBenchPlayerId(p.id);
                          e.dataTransfer.setData('text/plain', p.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedBenchPlayerId(null);
                          setDropTargetSlotId(null);
                        }}
                        onClick={() => {
                          if (activeSlotId && canEdit) {
                            handleAssignPlayer(activeSlotId, p.id);
                          }
                        }}
                        title={
                          activeSlotId
                            ? 'Klicken um auf ausgewählte Position zu setzen (oder aufs Spielfeld ziehen)'
                            : 'Aufs Spielfeld ziehen oder „+ Bank“ klicken'
                        }
                        className={`w-full p-2 rounded-xl border text-left text-xs transition-all flex items-center justify-between gap-2 ${
                          canEdit ? 'cursor-grab active:cursor-grabbing' : ''
                        } ${
                          isBeingDragged
                            ? 'opacity-50 border-red-500 bg-red-50'
                            : p.isOffline
                            ? 'bg-slate-100/80 border-slate-300 text-slate-600'
                            : 'bg-white border-slate-200 hover:border-red-300 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-full bg-slate-100 border border-slate-300 flex items-center justify-center font-bold text-red-600 font-mono text-[10px] overflow-hidden shrink-0">
                            {p.photoUrl ? (
                              <img
                                src={p.photoUrl}
                                alt={p.firstName}
                                className="w-full h-full object-cover pointer-events-none"
                              />
                            ) : (
                              <span>#{p.number}</span>
                            )}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1 min-w-0">
                              <span className="font-extrabold text-slate-900 truncate text-[11.5px]">
                                #{p.number} {p.firstName} {p.lastName}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[9.5px] text-slate-500">
                              <span>{p.position}</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5 text-amber-800 font-mono font-bold">
                                <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
                                {starVal}
                              </span>
                            </div>
                          </div>
                        </div>

                        {canEdit && (
                          <div className="shrink-0 flex items-center gap-1">
                            {activeSlotId && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAssignPlayer(activeSlotId, p.id);
                                }}
                                className="px-1.5 py-0.5 rounded-md bg-red-600 hover:bg-red-700 text-white font-bold text-[9.5px]"
                                title="In Startelf auf ausgewählte Position einsetzen"
                              >
                                + Feld
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={benchFull}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddToBench(p.id);
                              }}
                              className="px-1.5 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 disabled:opacity-40 disabled:cursor-not-allowed text-amber-900 border border-amber-300 font-bold text-[9.5px] flex items-center gap-0.5"
                              title={
                                benchFull
                                  ? `Ersatzbank voll (max. ${MAX_BENCH_PLAYERS} Spieler)`
                                  : 'Auf die Ersatzbank setzen'
                              }
                            >
                              <UserPlus className="w-2.5 h-2.5" />
                              <span>Bank</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
