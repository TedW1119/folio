import { useEffect, useState } from 'react';
import { applyUpdate, subscribeUpdate } from './updateState';

/** Shown only when a new version arrived while a form was open. */
export function UpdateBanner() {
  const [ready, setReady] = useState(false);
  useEffect(() => subscribeUpdate(setReady), []);
  if (!ready) return null;
  return (
    <div className="toast" role="status">
      <span>A new version of Folio is ready.</span>
      <button type="button" onClick={applyUpdate}>Update</button>
    </div>
  );
}
