import { useCallback, useEffect, useState } from 'react';

/**
 * Loads data from the API when the view opens and tracks the three view states: loading, error and data.
 * `errorStatus` is the HTTP status of the error (0 without a connection).
 * `load` must be stable (defined outside the component or wrapped in useCallback).
 * `reload()` fetches again after an operation; the data stays on screen while it runs.
 */
function useApiData(load) {
  const [state, setState] = useState({ data: null, loading: true, error: '', errorStatus: null });

  const apply = useCallback(
    (promise) =>
      promise.then(
        (data) => setState({ data, loading: false, error: '', errorStatus: null }),
        (err) => setState((current) => ({ ...current, loading: false, error: err.message, errorStatus: err.status })),
      ),
    [],
  );

  useEffect(() => {
    let active = true;
    load().then(
      (data) => active && setState({ data, loading: false, error: '', errorStatus: null }),
      (err) => active && setState((current) => ({ ...current, loading: false, error: err.message, errorStatus: err.status })),
    );
    return () => {
      active = false;
    };
  }, [load]);

  const reload = useCallback(() => apply(load()), [apply, load]);

  /** Shows the loading state again and fetches (the "Spróbuj ponownie" button). */
  const retry = useCallback(() => {
    setState({ data: null, loading: true, error: '', errorStatus: null });
    return apply(load());
  }, [apply, load]);

  return { ...state, reload, retry };
}

export default useApiData;
