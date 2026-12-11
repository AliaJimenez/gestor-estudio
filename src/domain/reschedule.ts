import { DEFAULT_DEADLINE, FULL_DAY_CAPACITY_MIN, PLAN_START_DATE } from '../data/calendar';
import { findDay, PLAN } from '../data/plan';
import type { Block, Day, IsoDate } from '../data/types';
import { BLOCK_TYPE_LABEL } from './blocks';
import { capacityOf, DEFAULT_RULES, isStudyDate, type CalendarRules } from './calendar';
import { doneBlockIds, hasActivity, type DayLog } from './dayLog';
import { addDays, formatDateShort } from './time';

/*
 * Automatic rescheduling of lost days.
 *
 * Everything here is pure: functions take the calendar model and return a new one.
 * The store (src/store/calendarStore.ts) just keeps the model and calls these.
 *
 * Vocabulary:
 *   placement   where a jornada sits now, plus blocks borrowed from other jornadas
 *   lost day    a past study day with a jornada and no activity at all -> cascade
 *   partial day a past day with some activity -> unfinished blocks become "recovery"
 *   cascade     the lost jornada moves to the next study day; later jornadas move only
 *               as far as needed (a free study day absorbs the shift)
 */

export type ExtraReason = 'recuperacion' | 'capacidad' | 'refuerzo' | 'fusion';

/** A block hosted by a jornada that is not its own (recovery, reinforcement, merge). */
export interface ExtraBlock {
  block: Block;
  fromDayId: string;
  reason: ExtraReason;
}

export interface Placement {
  /** Current date. Null when the jornada was merged into another one. */
  date: IsoDate | null;
  /** Blocks that run at the start of the day (recovery, reinforcement). */
  before: ExtraBlock[];
  /** Blocks appended at the end (merged jornada). */
  after: ExtraBlock[];
  /** Own blocks that were sent to another jornada. */
  removedBlockIds: string[];
  mergedInto?: string;
}

export type Placements = Record<string, Placement>;

export interface CalendarSnapshot {
  placements: Placements;
  rules: CalendarRules;
  deadline: IsoDate;
}

export type ChangeKind = 'perdido' | 'parcial' | 'manual' | 'fusion' | 'recuperacion-movida' | 'refuerzo';

export interface CalendarChange {
  id: string;
  /** ISO instant of the change. */
  at: string;
  kind: ChangeKind;
  message: string;
  details: string[];
  /** State before the change, used by "Deshacer". */
  before: CalendarSnapshot;
  undone: boolean;
  /** Dismissed from the notices on the Today screen. */
  seen: boolean;
  /** The change contains a decision worth confirming (capacity cut, recovery). */
  needsReview: boolean;
  /** For partial days: where the recovery blocks went, so the user can choose another jornada. */
  recovery?: { hostDayId: string; fromDayId: string };
}

/** A cascade that would push jornadas past the deadline: nothing is applied until the user decides. */
export interface OverflowDecision {
  /** Date of the lost day that triggered it. */
  date: IsoDate;
  dayId: string;
  overflowDayIds: string[];
  /** Last date the plan would reach if applied anyway. */
  lastDate: IsoDate;
}

export interface CalendarModel extends CalendarSnapshot {
  /** Last past date already checked for lost days. */
  lastProcessed: IsoDate;
  changes: CalendarChange[];
  pending: OverflowDecision | null;
}

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------

/**
 * Jornadas on their original dates. A full jornada whose original date has reduced capacity
 * is split right away, with the same rule as a cascade: with the plan starting on Dec 14,
 * Día 3 falls on the Dec 16 half day, so it keeps its Teoría and the other blocks run as
 * recovery at the start of Día 4 (the user chose this split).
 */
export function initialPlacements(plan: readonly Day[] = PLAN): Placements {
  const placements: Placements = Object.fromEntries(
    plan.map((d) => [d.id, { date: d.originalDate, before: [], after: [], removedBlockIds: [] }]),
  );
  applyCapacityCuts(
    placements,
    plan.map((d) => d.id),
    DEFAULT_RULES,
  );
  return placements;
}

export function initialModel(): CalendarModel {
  return {
    placements: initialPlacements(),
    rules: DEFAULT_RULES,
    deadline: DEFAULT_DEADLINE,
    lastProcessed: addDays(PLAN_START_DATE, -1),
    changes: [],
    pending: null,
  };
}

export interface EffectiveBlock {
  block: Block;
  /** Set when the block comes from another jornada. */
  extra?: ExtraBlock;
}

/** Blocks a jornada really has today: borrowed ones first, own ones, merged ones last. */
export function effectiveBlocks(day: Day, placement: Placement | undefined): EffectiveBlock[] {
  if (!placement) return day.blocks.map((block) => ({ block }));
  return [
    ...placement.before.map((extra) => ({ block: extra.block, extra })),
    ...day.blocks.filter((b) => !placement.removedBlockIds.includes(b.id)).map((block) => ({ block })),
    ...placement.after.map((extra) => ({ block: extra.block, extra })),
  ];
}

/** Effective blocks of a jornada by id, as plain blocks. */
export function blocksOf(placements: Placements, dayId: string): Block[] {
  const day = findDay(dayId);
  return day ? effectiveBlocks(day, placements[dayId]).map((e) => e.block) : [];
}

/** Placed jornadas sorted by current date. */
export function placedDays(placements: Placements): { dayId: string; date: IsoDate }[] {
  return Object.entries(placements)
    .filter((entry): entry is [string, Placement & { date: IsoDate }] => entry[1].date !== null)
    .map(([dayId, p]) => ({ dayId, date: p.date }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function dayOnDate(placements: Placements, date: IsoDate): string | undefined {
  return placedDays(placements).find((p) => p.date === date)?.dayId;
}

/** First study date on or after `from`. */
export function firstStudyDateFrom(from: IsoDate, rules: CalendarRules): IsoDate {
  let date = from;
  // The calendar has at most a handful of consecutive days off; 60 is a safety net.
  for (let i = 0; i < 60 && !isStudyDate(date, rules); i++) date = addDays(date, 1);
  return date;
}

export function nextStudyDate(after: IsoDate, rules: CalendarRules): IsoDate {
  return firstStudyDateFrom(addDays(after, 1), rules);
}

function label(dayId: string): string {
  return findDay(dayId)?.label ?? dayId;
}

function clonePlacements(placements: Placements): Placements {
  return structuredClone(placements);
}

function snapshot(model: CalendarSnapshot): CalendarSnapshot {
  return structuredClone({ placements: model.placements, rules: model.rules, deadline: model.deadline });
}

function blockNames(blocks: Block[]): string {
  const names = blocks.map((b) => BLOCK_TYPE_LABEL[b.type]);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`;
}

function nextChangeId(model: CalendarModel): string {
  return `chg-${model.changes.length + 1}`;
}

// ---------------------------------------------------------------------------
// Cascade
// ---------------------------------------------------------------------------

export interface CapacityCut {
  dayId: string;
  date: IsoDate;
  blocks: Block[];
  toDayId: string;
}

export interface CascadeResult {
  placements: Placements;
  moves: { dayId: string; from: IsoDate; to: IsoDate }[];
  cuts: CapacityCut[];
  /** Jornadas that would land after the deadline. */
  overflow: string[];
}

/**
 * Moves `lostDayId` to the next study day (never before `notBefore`, usually today) and
 * pushes the following jornadas only as far as needed. Then splits jornadas that landed
 * on a reduced-capacity date (Dec 16): the blocks that do not fit go, as recovery, to the
 * start of the next jornada.
 */
export function cascadeFrom(snapshotIn: CalendarSnapshot, lostDayId: string, notBefore?: IsoDate): CascadeResult {
  const placements = clonePlacements(snapshotIn.placements);
  const order = placedDays(placements);
  const startIndex = order.findIndex((p) => p.dayId === lostDayId);
  if (startIndex < 0) return { placements, moves: [], cuts: [], overflow: [] };

  const moves: CascadeResult['moves'] = [];
  let previousNewDate = order[startIndex].date;
  for (let i = startIndex; i < order.length; i++) {
    const { dayId, date } = order[i];
    // The lost jornada always moves; the others only if the previous one caught up with them.
    if (i > startIndex && date > previousNewDate) break;
    let newDate = nextStudyDate(previousNewDate, snapshotIn.rules);
    if (notBefore && newDate < notBefore) newDate = firstStudyDateFrom(notBefore, snapshotIn.rules);
    placements[dayId].date = newDate;
    moves.push({ dayId, from: date, to: newDate });
    previousNewDate = newDate;
  }

  const cuts = applyCapacityCuts(placements, moves.map((m) => m.dayId), snapshotIn.rules);
  const overflow = moves.filter((m) => m.to > snapshotIn.deadline).map((m) => m.dayId);
  return { placements, moves, cuts, overflow };
}

/**
 * Mutates `placements`: trims moved jornadas that exceed the capacity of a reduced day.
 * Full days are never trimmed: recovery blocks make them longer instead (no chain reaction).
 */
function applyCapacityCuts(placements: Placements, movedIds: string[], rules: CalendarRules): CapacityCut[] {
  const cuts: CapacityCut[] = [];
  for (const dayId of movedIds) {
    const placement = placements[dayId];
    const day = findDay(dayId);
    if (!day || !placement.date) continue;

    const capacity = capacityOf(placement.date, rules);
    if (capacity >= FULL_DAY_CAPACITY_MIN) continue;
    const blocks = effectiveBlocks(day, placement);
    const total = blocks.reduce((s, b) => s + b.block.durationMin, 0);
    if (total <= capacity) continue;

    // Keep the longest prefix that fits, so the study order is preserved.
    let used = 0;
    let keep = 0;
    while (keep < blocks.length && used + blocks[keep].block.durationMin <= capacity) {
      used += blocks[keep].block.durationMin;
      keep++;
    }
    const overflowBlocks = blocks.slice(keep);
    const order = placedDays(placements);
    const next = order[order.findIndex((p) => p.dayId === dayId) + 1];
    if (!next || overflowBlocks.length === 0) continue;

    const moved: ExtraBlock[] = overflowBlocks.map((eb) => {
      if (eb.extra) {
        placement.before = placement.before.filter((x) => x !== eb.extra);
        placement.after = placement.after.filter((x) => x !== eb.extra);
        return eb.extra;
      }
      placement.removedBlockIds.push(eb.block.id);
      return { block: { ...eb.block, id: `${eb.block.id}~cap` }, fromDayId: dayId, reason: 'capacidad' };
    });
    placements[next.dayId].before = [...moved, ...placements[next.dayId].before];
    cuts.push({ dayId, date: placement.date, blocks: moved.map((m) => m.block), toDayId: next.dayId });
  }
  return cuts;
}

// ---------------------------------------------------------------------------
// Reconcile: run on app open and at midnight
// ---------------------------------------------------------------------------

export interface ReconcileOptions {
  /** Apply the pending cascade even if it passes the deadline ("Mover igualmente"). */
  allowOverflow?: boolean;
}

/**
 * Checks every past date not yet processed, in order, and applies the rules:
 *   closed or all blocks done -> nothing (the latter waits for the day closure)
 *   some activity             -> unfinished blocks go to the start of the next jornada
 *   no activity               -> cascade; if it passes the deadline, stop and ask
 */
export function reconcile(
  model: CalendarModel,
  logs: Record<string, DayLog>,
  today: IsoDate,
  nowIso: string,
  options: ReconcileOptions = {},
): CalendarModel {
  let current: CalendarModel = { ...model, pending: null };
  let allowOverflow = options.allowOverflow ?? false;

  for (let date = addDays(current.lastProcessed, 1); date < today; date = addDays(date, 1)) {
    const dayId = dayOnDate(current.placements, date);
    if (dayId) {
      const log = logs[dayId];
      const blocks = blocksOf(current.placements, dayId);
      const done = doneBlockIds(log);
      const allDone = blocks.every((b) => done.has(b.id));

      if (!log?.closedAt && !allDone) {
        if (hasActivity(log)) {
          current = recoverUnfinished(current, dayId, done, nowIso);
        } else {
          const result = cascadeFrom(current, dayId, today);
          if (result.overflow.length > 0 && !allowOverflow) {
            return {
              ...current,
              lastProcessed: addDays(date, -1),
              pending: {
                date,
                dayId,
                overflowDayIds: result.overflow,
                lastDate: result.moves.at(-1)!.to,
              },
            };
          }
          allowOverflow = false; // "Mover igualmente" only covers this one cascade
          current = applyCascade(current, dayId, date, result, nowIso);
        }
      }
    }
    current = { ...current, lastProcessed: date };
  }
  return current;
}

function applyCascade(
  model: CalendarModel,
  dayId: string,
  date: IsoDate,
  result: CascadeResult,
  nowIso: string,
): CalendarModel {
  const first = result.moves[0];
  const message = `Moví tu ${label(dayId)} del ${formatDateShort(date)} al ${formatDateShort(first.to)} porque no registraste actividad.`;
  const details: string[] = [];
  const followers = result.moves.length - 1;
  if (followers > 0) {
    details.push(
      followers === 1
        ? 'La jornada siguiente se corrió un día de estudio.'
        : `Las ${followers} jornadas siguientes se corrieron un día de estudio.`,
    );
  }
  for (const cut of result.cuts) {
    details.push(
      `${label(cut.dayId)} cae en un día de capacidad reducida (${formatDateShort(cut.date)}): ` +
        `${blockNames(cut.blocks)} pasan como recuperación al inicio de ${label(cut.toDayId)}.`,
    );
  }
  for (const id of result.overflow) {
    details.push(`${label(id)} queda después de la fecha límite.`);
  }

  const change: CalendarChange = {
    id: nextChangeId(model),
    at: nowIso,
    kind: 'perdido',
    message,
    details,
    before: snapshot(model),
    undone: false,
    seen: false,
    needsReview: result.cuts.length > 0,
  };
  return { ...model, placements: result.placements, changes: [...model.changes, change] };
}

/** Partial day: unfinished blocks go, as recovery, to the start of the next jornada. */
function recoverUnfinished(model: CalendarModel, dayId: string, done: Set<string>, nowIso: string): CalendarModel {
  const order = placedDays(model.placements);
  const next = order[order.findIndex((p) => p.dayId === dayId) + 1];
  if (!next) return model; // last jornada: it stays pending; the user can move it

  const placements = clonePlacements(model.placements);
  const placement = placements[dayId];
  const day = findDay(dayId)!;
  const unfinished = effectiveBlocks(day, placement).filter((eb) => !done.has(eb.block.id));
  if (unfinished.length === 0) return model;

  const moved: ExtraBlock[] = unfinished.map((eb) => {
    if (eb.extra) {
      placement.before = placement.before.filter((x) => x.block.id !== eb.block.id);
      placement.after = placement.after.filter((x) => x.block.id !== eb.block.id);
      return eb.extra;
    }
    placement.removedBlockIds.push(eb.block.id);
    return { block: { ...eb.block, id: `${eb.block.id}~rec` }, fromDayId: dayId, reason: 'recuperacion' };
  });
  placements[next.dayId].before = [...moved, ...placements[next.dayId].before];

  const change: CalendarChange = {
    id: nextChangeId(model),
    at: nowIso,
    kind: 'parcial',
    message:
      `${label(dayId)} quedó a medias: ${blockNames(moved.map((m) => m.block))} pasan como recuperación ` +
      `al inicio de ${label(next.dayId)} (${formatDateShort(next.date)}).`,
    details: [],
    before: snapshot(model),
    undone: false,
    seen: false,
    needsReview: true,
    recovery: { hostDayId: next.dayId, fromDayId: dayId },
  };
  return { ...model, placements, changes: [...model.changes, change] };
}

// ---------------------------------------------------------------------------
// User actions
// ---------------------------------------------------------------------------

/** The only change that can be undone: the most recent one that is still active. */
export function undoableChange(model: CalendarModel): CalendarChange | undefined {
  return [...model.changes].reverse().find((c) => !c.undone);
}

/**
 * Restores where the jornadas were before the latest change. Settings (extra Saturdays,
 * deadline) are kept as they are now. The processed-dates marker is kept too, so an
 * undone lost day stays where it was (shown as pending) instead of moving again.
 */
export function undoLast(model: CalendarModel): CalendarModel {
  const change = undoableChange(model);
  if (!change) return model;
  return {
    ...model,
    placements: structuredClone(change.before.placements),
    pending: null,
    changes: model.changes.map((c) => (c.id === change.id ? { ...c, undone: true, seen: true } : c)),
  };
}

export function markSeen(model: CalendarModel, changeId: string): CalendarModel {
  return { ...model, changes: model.changes.map((c) => (c.id === changeId ? { ...c, seen: true } : c)) };
}

/** Study dates from `from` that have no jornada yet (targets for a manual move). */
export function freeStudyDates(model: CalendarSnapshot, from: IsoDate, until: IsoDate): IsoDate[] {
  const taken = new Set(placedDays(model.placements).map((p) => p.date));
  const result: IsoDate[] = [];
  for (let d = from; d <= until; d = addDays(d, 1)) {
    if (isStudyDate(d, model.rules) && !taken.has(d)) result.push(d);
  }
  return result;
}

/** Moves one jornada to a free study date. Other jornadas are not touched. */
export function moveDay(model: CalendarModel, dayId: string, to: IsoDate, nowIso: string): CalendarModel {
  const placement = model.placements[dayId];
  if (!placement?.date || dayOnDate(model.placements, to) || !isStudyDate(to, model.rules)) return model;
  const placements = clonePlacements(model.placements);
  placements[dayId].date = to;
  const change: CalendarChange = {
    id: nextChangeId(model),
    at: nowIso,
    kind: 'manual',
    message: `Moviste tu ${label(dayId)} del ${formatDateShort(placement.date)} al ${formatDateShort(to)}.`,
    details: [],
    before: snapshot(model),
    undone: false,
    seen: true,
    needsReview: false,
  };
  return { ...model, placements, changes: [...model.changes, change] };
}

/** "Elegir otra fecha" for recovery blocks: moves the blocks borrowed from `fromDayId` to another jornada. */
export function moveRecovery(
  model: CalendarModel,
  hostDayId: string,
  fromDayId: string,
  toDayId: string,
  nowIso: string,
): CalendarModel {
  if (hostDayId === toDayId) return model;
  const placements = clonePlacements(model.placements);
  const moving = placements[hostDayId].before.filter((x) => x.fromDayId === fromDayId);
  if (moving.length === 0 || !placements[toDayId]?.date) return model;
  placements[hostDayId].before = placements[hostDayId].before.filter((x) => x.fromDayId !== fromDayId);
  placements[toDayId].before = [...moving, ...placements[toDayId].before];
  const change: CalendarChange = {
    id: nextChangeId(model),
    at: nowIso,
    kind: 'recuperacion-movida',
    message: `La recuperación de ${label(fromDayId)} pasó a ${label(toDayId)} (${formatDateShort(placements[toDayId].date!)}).`,
    details: [],
    before: snapshot(model),
    undone: false,
    seen: true,
    needsReview: false,
  };
  return { ...model, placements, changes: [...model.changes, change] };
}

// ---------------------------------------------------------------------------
// Deadline: margin and ways out of an overflow
// ---------------------------------------------------------------------------

export interface Margin {
  /** Study dates from today to the deadline, inclusive. */
  studyDaysLeft: number;
  /** Jornadas still ahead (placed today or later and not closed). */
  jornadasLeft: number;
  margin: number;
}

export function computeMargin(model: CalendarSnapshot, logs: Record<string, DayLog>, today: IsoDate): Margin {
  // Before the plan starts, days before the first jornada do not count.
  const from = today < PLAN_START_DATE ? PLAN_START_DATE : today;
  let studyDaysLeft = 0;
  for (let d = from; d <= model.deadline; d = addDays(d, 1)) if (isStudyDate(d, model.rules)) studyDaysLeft++;
  const jornadasLeft = placedDays(model.placements).filter((p) => p.date >= today && !logs[p.dayId]?.closedAt).length;
  return { studyDaysLeft, jornadasLeft, margin: studyDaysLeft - jornadasLeft };
}

/** Optional content: merges that touch it are proposed first. */
const OPTIONAL_CONTENT = /AWS|Terraform|OpenSearch/i;

export interface MergeProposal {
  /** Jornada that receives the blocks. */
  intoDayId: string;
  /** Jornada whose blocks are appended and that disappears from the calendar. */
  fromDayId: string;
  reason: string;
  studyMinutes: number;
}

/**
 * Pairs of consecutive future jornadas that could be merged to free one study day.
 * The last jornada (final simulation) is never merged. Pairs with optional content
 * (AWS, Terraform, OpenSearch) come first, then the lightest pairs.
 */
export function mergeProposals(model: CalendarSnapshot, logs: Record<string, DayLog>, today: IsoDate): MergeProposal[] {
  const lastId = PLAN.at(-1)!.id;
  const future = placedDays(model.placements).filter(
    (p) => p.date > today && !hasActivity(logs[p.dayId]) && p.dayId !== lastId,
  );
  const proposals: (MergeProposal & { optional: boolean })[] = [];
  for (let i = 0; i < future.length - 1; i++) {
    const a = future[i].dayId;
    const b = future[i + 1].dayId;
    const blocks = [...blocksOf(model.placements, a), ...blocksOf(model.placements, b)];
    const optional = blocks.some((bl) => OPTIONAL_CONTENT.test(`${bl.title} ${bl.description}`));
    proposals.push({
      intoDayId: a,
      fromDayId: b,
      optional,
      studyMinutes: blocks.reduce((s, bl) => s + bl.durationMin, 0),
      reason: optional
        ? 'Incluye contenido opcional (AWS, Terraform, OpenSearch) que se puede leer en menos tiempo.'
        : 'Jornadas consecutivas con menos carga total.',
    });
  }
  proposals.sort((x, y) => Number(y.optional) - Number(x.optional) || x.studyMinutes - y.studyMinutes);
  return proposals.slice(0, 3).map(({ optional: _optional, ...p }) => p);
}

/** Appends `fromDayId`'s blocks to `intoDayId` and frees its date. */
export function applyMerge(model: CalendarModel, proposal: MergeProposal, nowIso: string): CalendarModel {
  const placements = clonePlacements(model.placements);
  const from = placements[proposal.fromDayId];
  const into = placements[proposal.intoDayId];
  const fromDay = findDay(proposal.fromDayId);
  if (!fromDay || !from.date || !into.date) return model;

  const merged: ExtraBlock[] = effectiveBlocks(fromDay, from).map((eb) =>
    eb.extra ?? { block: { ...eb.block, id: `${eb.block.id}~fus` }, fromDayId: proposal.fromDayId, reason: 'fusion' },
  );
  into.after = [...into.after, ...merged];
  placements[proposal.fromDayId] = {
    date: null,
    before: [],
    after: [],
    removedBlockIds: fromDay.blocks.map((b) => b.id),
    mergedInto: proposal.intoDayId,
  };
  const change: CalendarChange = {
    id: nextChangeId(model),
    at: nowIso,
    kind: 'fusion',
    message: `Fusioné ${label(proposal.fromDayId)} con ${label(proposal.intoDayId)} (${formatDateShort(into.date)}).`,
    details: [],
    before: snapshot(model),
    undone: false,
    seen: true,
    needsReview: false,
  };
  return { ...model, placements, changes: [...model.changes, change] };
}

/** dayId -> current date, for placed jornadas only. */
export function currentDatesOf(placements: Placements): Record<string, IsoDate> {
  return Object.fromEntries(placedDays(placements).map((p) => [p.dayId, p.date]));
}

/**
 * Adds a reinforcement block (from the day closure) at the start of the next jornada
 * scheduled after `today`. Replaces an earlier reinforcement from the same day.
 */
export function addReinforcement(model: CalendarModel, fromDayId: string, block: Block, today: IsoDate, nowIso: string): CalendarModel {
  const next = placedDays(model.placements).find((p) => p.date > today && p.dayId !== fromDayId);
  if (!next) return model;
  const placements = clonePlacements(model.placements);
  const host = placements[next.dayId];
  host.before = [
    { block, fromDayId, reason: 'refuerzo' },
    ...host.before.filter((x) => !(x.reason === 'refuerzo' && x.fromDayId === fromDayId)),
  ];
  const change: CalendarChange = {
    id: nextChangeId(model),
    at: nowIso,
    kind: 'refuerzo',
    message: `Añadí 10 min de refuerzo de ${label(fromDayId)} al inicio de ${label(next.dayId)} (${formatDateShort(next.date)}).`,
    details: [],
    before: snapshot(model),
    undone: false,
    seen: false,
    needsReview: false,
  };
  return { ...model, placements, changes: [...model.changes, change] };
}
