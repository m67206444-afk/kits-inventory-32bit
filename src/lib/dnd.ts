import type { SlotDTO } from './types';

/**
 * What dropping the kit of `from` onto `to` does:
 * - move:   empty square in the same zone
 * - swap:   occupied square in the same zone (asks for confirmation first)
 * - fault:  serviceable kit onto an empty waiting-for-repair square (opens the fault dialog)
 * - repair: waiting-for-repair kit onto an empty serviceable square (opens the transfer dialog)
 * - reject: occupied square in the other zone
 * - none:   nothing to do (same square, or nothing being dragged)
 */
export type DropOutcome = 'none' | 'move' | 'swap' | 'fault' | 'repair' | 'reject';

export function dropOutcome(from: SlotDTO, to: SlotDTO): DropOutcome {
  if (!from.kit || from.id === to.id) return 'none';
  const sameZone = from.zone === to.zone;
  if (to.kit) return sameZone ? 'swap' : 'reject';
  if (sameZone) return 'move';
  return to.zone === 'UNSERVICEABLE' ? 'fault' : 'repair';
}
