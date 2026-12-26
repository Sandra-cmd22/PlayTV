import { useCallback, useEffect, useRef } from 'react';
import type { FocusNodeMeta } from './focusTypes';
import { useFocusManagerOptional } from './FocusContext';

export interface UseFocusableOptions extends Omit<FocusNodeMeta, 'id'> {
  disabled?: boolean;
}

export function useFocusable(id: string, options: UseFocusableOptions, deps: unknown[] = []) {
  const manager = useFocusManagerOptional();
  const elementRef = useRef<HTMLElement | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const sync = useCallback(
    (el: HTMLElement | null) => {
      elementRef.current = el;
      if (!manager?.enabled || optionsRef.current.disabled) {
        if (!el) manager?.unregister(id);
        return;
      }
      if (!el) {
        manager.unregister(id);
        return;
      }
      const { disabled: _d, ...meta } = optionsRef.current;
      manager.register({ ...meta, id, element: el });
    },
    [manager, id],
  );

  useEffect(() => {
    if (elementRef.current) sync(elementRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sync, id, ...deps]);

  const ref = useCallback(
    (el: HTMLElement | null) => {
      sync(el);
    },
    [sync],
  );

  return {
    ref,
    className: '',
    tabIndex: manager?.enabled ? -1 : undefined,
  };
}