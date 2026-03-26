'use server';

import { getGroupsBySubject, GroupData } from '@/lib/groups';

/**
 * Server action для получения групп по предмету
 * Использует процедуру am_GetGroupsBySubject
 */
export async function fetchGroupsBySubject(
  facultyId: number,
  subjectId?: number,
  yearEnter?: number,
  planId?: number,
  subPlanId?: number,
  numTerm?: number,
  onlyActive: boolean = true
): Promise<{
  success: boolean;
  groups?: GroupData[];
  error?: string;
}> {
  console.log('[groupActions] fetchGroupsBySubject вызван с параметрами:', {
    facultyId,
    subjectId,
    yearEnter,
    planId,
    subPlanId,
    numTerm,
    onlyActive
  });
  
  const result = await getGroupsBySubject({
    facultyId,
    subjectId,
    yearEnter,
    planId,
    subPlanId,
    numTerm,
    onlyActive
  });
  
  console.log('[groupActions] результат:', {
    success: result.success,
    groupsCount: result.groups?.length || 0,
    error: result.error
  });
  
  return result;
}
