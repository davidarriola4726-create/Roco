import { useEffect } from 'react';

/**
 * Adds a body class while a printable document modal is active
 * so @media print isolates exclusively that modal sheet.
 */
export function usePrintModal(isOpen: boolean) {
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('has-print-modal');
    return () => {
      document.body.classList.remove('has-print-modal');
    };
  }, [isOpen]);
}
