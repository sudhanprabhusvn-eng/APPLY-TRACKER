import { useEffect } from 'react';

/**
 * Updates document.title consistently for each route.
 * @param {string} title
 */
export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title
      ? `${title} — ApplyTrack`
      : 'ApplyTrack — Internship & Job Application Tracker';
  }, [title]);
}

export default useDocumentTitle;
