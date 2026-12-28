import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fampocket } from '@/api/famPocketClient';

function useGoalEvents(familyGroupId, eventType, queryKey) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!familyGroupId) return;
    const handleLocalUpdate = (event) => {
      if (!event.detail?.familyId || event.detail.familyId === familyGroupId) {
        queryClient.invalidateQueries({ queryKey: [queryKey, familyGroupId] });
      }
    };
    window.addEventListener('fampocket:local-data-updated', handleLocalUpdate);
    const unsubscribe = fampocket.entities.Goal.subscribe((event) => {
      if (event.family_id === familyGroupId && event.type === eventType) {
        queryClient.invalidateQueries({ queryKey: [queryKey, familyGroupId] });
      }
    });
    return () => {
      window.removeEventListener('fampocket:local-data-updated', handleLocalUpdate);
      unsubscribe();
    };
  }, [familyGroupId, eventType, queryKey, queryClient]);
}

export function useGoals(familyGroupId) {
  useGoalEvents(familyGroupId, 'goals', 'goals');
  return useQuery({
    queryKey: ['goals', familyGroupId],
    queryFn: async () => fampocket.entities.Goal.filter({ family_group_id: familyGroupId }),
    enabled: !!familyGroupId,
  });
}

export function useContributions(familyGroupId) {
  useGoalEvents(familyGroupId, 'contributions', 'contributions');
  return useQuery({
    queryKey: ['contributions', familyGroupId],
    queryFn: async () => fampocket.entities.Contribution.filter({ family_group_id: familyGroupId }, '-date', 500),
    enabled: !!familyGroupId,
  });
}

export function useRefreshGoals() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['goals'] });
    queryClient.invalidateQueries({ queryKey: ['contributions'] });
  };
}