'use client';

import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { clientApi, errorMessage } from '@/lib/api';
import { usePortfolio, type PortfolioResponse, type PortfolioPeriod } from '../engine-queries';

export { usePortfolio };
export type { PortfolioResponse, PortfolioPeriod };

/** Excel export of the screen (sheet "Plants" + sheet "Issues"): same endpoint with format=xlsx. */
const portfolioFile = ({ date, standard }: { date: string; standard: string }) => ({
  method: 'GET' as const,
  fallbackName: `Portfolio-${date}.xlsx`,
  query: { date, standard, format: 'xlsx' },
});

export function usePortfolioExport() {
  return useMutation({
    mutationFn: (q: { date: string; standard: string }) => clientApi.download('/company/portfolio', portfolioFile(q)),
    onError: (e) => toast.error(errorMessage(e)),
  });
}

/** The same .xlsx, handed back (its sheets become the PDF, so both files hold the same records). */
export const fetchPortfolioXlsx = async (q: { date: string; standard: string }) =>
  (await clientApi.fetchFile('/company/portfolio', portfolioFile(q))).blob;
