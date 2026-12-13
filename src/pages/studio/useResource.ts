import { useCallback, useEffect, useState } from 'react';
import type { StudioResource, StudioResourceMap } from '../../lib/api';
import { errMsg, useApp } from '../../lib/store';

/** Load / save / delete helper for StudioOS resources with toasts on error. */
export function useResource<K extends StudioResource>(resource: K) {
  const { api, toast } = useApp();
  const [items, setItems] = useState<StudioResourceMap[K][]>([]);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try {
      setItems([...(await api.list(resource))]);
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setLoading(false);
    }
  }, [api, resource, toast]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const save = async (item: StudioResourceMap[K], msg = 'Saved') => {
    try {
      await api.save(resource, item);
      await refresh();
      toast(msg);
      return true;
    } catch (e) {
      toast(errMsg(e), 'err');
      return false;
    }
  };
  const remove = async (id: string) => {
    try {
      await api.remove(resource, id);
      await refresh();
      toast('Deleted');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };
  return { items, loading, refresh, save, remove };
}
