import { useEffect } from 'react';
import { startLoadingCursor } from '../lib/loadingCursor.js';

/** Спінер-курсор, поки isLoading === true; прибирає за собою при зміні й при unmount. */
export function useLoadingCursor(isLoading) {
  useEffect(() => (isLoading ? startLoadingCursor() : undefined), [isLoading]);
}
