import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fampocket } from '@/api/famPocketClient';
import { sortExpensesDesc } from '@/lib/expenseSort';
import { listLocalExpenses } from '@/repositories/expenseRepository';
import { synchronizeFamily } from '@/offline/syncEngine';

function useFamilyEventRefresh(familyGroupId, eventType, queryKey) {
  const queryClient = useQueryClient();
  const key = queryKey[0];
  useEffect(() => {
    if (!familyGroupId) return;
    const handleLocalUpdate = (event) => {
      if (!event.detail?.familyId || event.detail.familyId === familyGroupId) {
        queryClient.invalidateQueries({ queryKey: [key, familyGroupId] });
      }
    };
    window.addEventListener('fampocket:local-data-updated', handleLocalUpdate);
    const unsubscribe = fampocket.entities.FamilyGroup.subscribe((event) => {
      if (event.family_id === familyGroupId && event.type === eventType) {
        queryClient.invalidateQueries({ queryKey: [key, familyGroupId] });
      }
    });
    return () => {
      window.removeEventListener('fampocket:local-data-updated', handleLocalUpdate);
      unsubscribe();
    };
  }, [familyGroupId, eventType, key, queryClient]);
}

export function useCurrentUser() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['currentUser'],
    queryFn: async () => {
      try {
        return await fampocket.auth.me();
      } catch {
        return null;
      }
    },
    staleTime: 1000 * 30,
  });
  useEffect(() => {
    if (!query.data?.id) return;
    return fampocket.entities.FamilyGroup.subscribe((event) => {
      if (event.user_id === query.data.id && event.type === 'family' && event.action === 'deleted') {
        queryClient.invalidateQueries({ queryKey: ['currentUser'] });
      }
    });
  }, [query.data?.id, queryClient]);
  return query;
}

export function useFamilyGroup(familyGroupId) {
  const queryClient = useQueryClient();
  // Realtime: when any family member changes the shared Bank/Cash balances
  // (or any other FamilyGroup field), every member's cached copy is refreshed
  // immediately so the balance display stays in sync across devices.
  useEffect(() => {
    if (!familyGroupId) return;
    const handleLocalUpdate = (event) => {
      if (!event.detail?.familyId || event.detail.familyId === familyGroupId) {
        queryClient.invalidateQueries({ queryKey: ['familyGroup', familyGroupId] });
      }
    };
    window.addEventListener('fampocket:local-data-updated', handleLocalUpdate);
    const unsubscribe = fampocket.entities.FamilyGroup.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ['familyGroup', familyGroupId] });
    });
    return () => {
      window.removeEventListener('fampocket:local-data-updated', handleLocalUpdate);
      unsubscribe();
    };
  }, [familyGroupId, queryClient]);

  return useQuery({
    queryKey: ['familyGroup', familyGroupId],
    queryFn: async () => fampocket.entities.FamilyGroup.get(familyGroupId),
    enabled: !!familyGroupId,
  });
}

export function useFamilyMembers(familyGroupId) {
  useFamilyEventRefresh(familyGroupId, 'family', ['familyMembers', familyGroupId]);
  return useQuery({
    queryKey: ['familyMembers', familyGroupId],
    queryFn: async () => fampocket.entities.FamilyMember.filter({ family_group_id: familyGroupId }),
    enabled: !!familyGroupId,
  });
}

export function useCategories(familyGroupId) {
  useFamilyEventRefresh(familyGroupId, 'categories', ['categories', familyGroupId]);
  return useQuery({
    queryKey: ['categories', familyGroupId],
    queryFn: async () => fampocket.entities.Category.filter({ family_group_id: familyGroupId }),
    enabled: !!familyGroupId,
  });
}

// React Query gives each immutable data snapshot a new identity on change.
// A new route can reuse the display order without re-parsing every timestamp.
// No account or family key is retained, and writes still use the original rows.
const displayOrder = new WeakMap();
function newestFirst(rows) {
  if (!Array.isArray(rows)) return [];
  if (!displayOrder.has(rows)) displayOrder.set(rows, sortExpensesDesc(rows));
  return displayOrder.get(rows);
}

export function useExpenses(familyGroupId) {
  useFamilyEventRefresh(familyGroupId, 'expense', ['expenses', familyGroupId]);
  return useQuery({
    queryKey: ['expenses', familyGroupId],
    queryFn: async () => {
      const local = await listLocalExpenses(familyGroupId);
      if (navigator.onLine) {
        synchronizeFamily(familyGroupId).catch(() => {});
      }
      return local;
    },
    // Always newest â†’ oldest by the expense's own date + logged time, so lists
    // and optimistic inserts never fall back to document order.
    select: newestFirst,
    enabled: !!familyGroupId,
  });
}

export function useCategoryBudgets(familyGroupId) {
  useFamilyEventRefresh(familyGroupId, 'budget', ['categoryBudgets', familyGroupId]);
  return useQuery({
    queryKey: ['categoryBudgets', familyGroupId],
    queryFn: async () => fampocket.entities.CategoryBudget.filter({ family_group_id: familyGroupId }),
    enabled: !!familyGroupId,
  });
}

export function useNotifications() {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const queryKey = ['notifications', user?.id];

  // Realtime: keep the badge in sync the moment a notification is created or
  // updated, so new notifications appear immediately and read state is always
  // authoritative (no stale cached counts). One subscription per mounted bell,
  // cleaned up on unmount â€” no duplicate or lingering listeners.
  useEffect(() => {
    if (!user?.id) return;
    const handleLocalUpdate = () => queryClient.invalidateQueries({ queryKey });
    window.addEventListener('fampocket:local-data-updated', handleLocalUpdate);
    const unsubscribe = fampocket.entities.Notification.subscribe(() => {
      queryClient.invalidateQueries({ queryKey });
    });
    return () => {
      window.removeEventListener('fampocket:local-data-updated', handleLocalUpdate);
      unsubscribe();
    };
  }, [user?.id, queryClient]);

  return useQuery({
    queryKey,
    queryFn: async () => {
      if (!user?.id) return [];
      return fampocket.entities.Notification.filter({ user_id: user.id }, '-created_date', 50);
    },
    enabled: !!user?.id,
    staleTime: 1000 * 15,
  });
}

export function useUnreadNotificationCount() {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const queryKey = ['unreadNotificationCount', user?.id];

  useEffect(() => {
    if (!user?.id) return;
    const handleLocalUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
      queryClient.invalidateQueries({ queryKey });
    };
    window.addEventListener('fampocket:local-data-updated', handleLocalUpdate);
    const unsubscribe = fampocket.entities.Notification.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user.id] });
      queryClient.invalidateQueries({ queryKey });
    });
    return () => {
      window.removeEventListener('fampocket:local-data-updated', handleLocalUpdate);
      unsubscribe();
    };
  }, [user?.id, queryClient]);

  return useQuery({
    queryKey,
    queryFn: async () => user?.id ? fampocket.entities.Notification.unreadCount() : 0,
    enabled: !!user?.id,
    staleTime: 1000 * 15,
  });
}

export function useRefreshFamily() {
  const queryClient = useQueryClient();
  return () => {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: ['currentUser'] }),
      queryClient.invalidateQueries({ queryKey: ['expenses'] }),
      queryClient.invalidateQueries({ queryKey: ['categories'] }),
      queryClient.invalidateQueries({ queryKey: ['categoryBudgets'] }),
      queryClient.invalidateQueries({ queryKey: ['familyMembers'] }),
      queryClient.invalidateQueries({ queryKey: ['familyGroup'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
  };
}